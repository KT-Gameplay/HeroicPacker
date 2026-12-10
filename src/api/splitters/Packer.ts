import type { Rect } from 'api/types';
import Splitter from './Splitter';

class Packer extends Splitter {

    override doCheck(data: string, cb: (checked: boolean) => void) {
        if (!data) {
            cb(false);
            return;
        }

        const lines = data.trim().split(/\r?\n/);

        cb(lines.some(line =>
            /^[^=]+=\s*\d+\s+\d+\s+\d+\s+\d+\s*$/.test(line)
        ));
    }

    override doSplit(data: string, cb: (res: Rect[] | false) => void) {
        if (!data) {
            cb(false);
            return;
        }

        const res: Rect[] = [];

        const lines = data.trim().split(/\r?\n/);

        for (const line of lines) {
            const parts = line.split('=');

            if (parts.length !== 2) continue;

            const name = Splitter.fixFileName(parts[0].trim());
            const values = parts[1].trim().split(/\s+/).map(Number);

            if (values.length !== 4 || values.some(v => !Number.isFinite(v))) {
                continue;
            }

            const [x, y, w, h] = values;

            if (w <= 0 || h <= 0) continue;

            res.push({
                name,
                frame: { x, y, w, h },
                spriteSourceSize: { x: 0, y: 0, w, h },
                sourceSize: { w, h },
                frameSize: { x: 0, y: 0, w, h },
                rotated: false,
                trimmed: false
            });
        }

        cb(res.length > 0 ? res : false);
    }

    override get splitterName() {
        return 'Packer';
    }
}

export default Packer;
