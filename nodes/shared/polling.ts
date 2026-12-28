import type { IDataObject, IPollFunctions } from 'n8n-workflow';

/** Ids remembered per trigger. Every id in the window that is read stays well inside it. */
const REMEMBERED = 2000;

export interface PolledRow {
	/** Names one event: the same event never starts the workflow twice. */
	key: string;
	json: IDataObject;
}

interface Memory extends IDataObject {
	about?: string;
	seen?: string[];
	checkedAt?: number;
}

/**
 * Turns "the rows Jobiba lists now" into "the rows that are new".
 *
 * - Test step in the editor: the first few rows, and nothing is remembered.
 * - First check after the workflow is switched on, or after its settings changed: what
 *   is already there is remembered and not sent (`sendFirst` = states, such as a job
 *   about to close, which are worth knowing even when they began earlier). n8n also
 *   checks once at the moment of switching on, but keeps what a node remembers there
 *   only when it sent something: the first check at a poll time is the starting point.
 * - Later checks: only events not seen before, oldest first.
 *
 * Jobiba is asked at most once every `everyMinutes`, whatever poll time is set: a day
 * of checks then stays inside the daily allowance of a free account.
 */
export async function newRows(
	context: IPollFunctions,
	options: { about: IDataObject; everyMinutes: number; sendFirst?: boolean },
	read: (memory: IDataObject) => Promise<PolledRow[]>,
): Promise<IDataObject[] | null> {
	if (context.getMode() === 'manual') {
		const rows = await read({});
		return rows.length > 0 ? rows.slice(0, 3).map((row) => row.json) : null;
	}

	const memory = context.getWorkflowStaticData('node') as Memory;
	const about = JSON.stringify(options.about);
	const first = memory.about !== about || !memory.seen;
	const now = Date.now();
	if (
		!first &&
		memory.checkedAt &&
		now - memory.checkedAt < options.everyMinutes * 60_000 - 5_000
	) {
		return null;
	}

	if (first) {
		for (const key of Object.keys(memory)) delete memory[key];
	}
	const rows = await read(memory);
	const seen = new Set(memory.seen ?? []);
	const fresh = rows.filter((row) => !seen.has(row.key));

	memory.about = about;
	memory.checkedAt = now;
	memory.seen = [...(memory.seen ?? []), ...fresh.map((row) => row.key).reverse()].slice(
		-REMEMBERED,
	);

	if (fresh.length === 0 || (first && !options.sendFirst)) return null;
	return fresh.reverse().map((row) => row.json);
}
