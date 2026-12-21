import type { LoadedImages } from 'api/types';
import type { AnimationFile } from 'api/FunkinPackerApi';
import type { AtlasMeta } from 'api/utils/AtlasMeta';
import { baseName, classify, planJobs, readSheetMeta, type InputFile } from 'api/utils/SheetJobs';
import type { RepackInfoEvent } from '../ui/StatsInfo';
import { readJobFrames } from './BulkRepack';
import { readFile } from './FileInputs';

const SHEET_DATA = /\.(xml|json|txt|atlas|plist)$/i;
const PICTURE = /\.png$/i;

export type DroppedSheets = Readonly<{
	images: LoadedImages;
	rest: File[];
	name: string | null;
	animation: AnimationFile | null;
	meta: AtlasMeta | null;
	info: RepackInfoEvent | null;
	skipped: string[];
}>;

export function hasSheetData(files: ReadonlyArray<File>) {
	return files.some(file => SHEET_DATA.test(file.name));
}

export async function readDroppedSheets(files: ReadonlyArray<File>): Promise<DroppedSheets> {
	const candidates = files.filter(file => SHEET_DATA.test(file.name) || PICTURE.test(file.name));
	const inputs = await Promise.all(candidates.map(file => readFile(file, file.name)));
	const sourceOf = new Map<InputFile, File>(inputs.map((input, i) => [input, candidates[i]]));

	const { jobs, skipped } = planJobs(classify(inputs), false, "texture");
	const sheetJobs = jobs.filter(job => job.sheets.length);
	const used = new Set<File>();
	const images: LoadedImages = {};
	const failed: string[] = [];
	let info: RepackInfoEvent | null = null;

	for (const job of sheetJobs) {
		for (const sheet of job.sheets) used.add(sourceOf.get(sheet.picture));

		try {
			const read = await readJobFrames(job);
			Object.assign(images, read.images);
			if (sheetJobs.length === 1 && read.textures.length === 1) info = { ...read.textures[0], totalFrames: read.order.length };
		}
		catch (e) {
			failed.push(e instanceof Error ? e.message : String(e));
		}
	}

	const leftover = candidates.filter(file => PICTURE.test(file.name) && !used.has(file));
	const sheets = sheetJobs.flatMap(job => job.sheets);
	const atlas = sheetJobs.find(job => job.animation);

	return {
		images,
		rest: files.filter(file => !used.has(file)),
		name: sheetJobs.length ? sheetJobs[0].name : null,
		animation: atlas ? { name: baseName(atlas.animation.name), data: atlas.animation.text } : null,
		meta: sheets.length === 1 ? readSheetMeta(sheets[0]) : null,
		info,
		skipped: [...skipped.filter(reason => !leftover.some(file => reason.startsWith(file.name + " "))), ...failed]
	};
}
