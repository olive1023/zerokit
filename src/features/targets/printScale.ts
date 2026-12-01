import type { PageSize } from '../../pdf/layout';
import { ls } from '../../state';

export interface PrintScale { pageSize: PageSize; scaleX: number; scaleY: number; verifiedAt: string; ok: boolean }
const KEY = 'zk:printScale';
export const getPrintScales = () => ls.get<Partial<Record<PageSize, PrintScale>>>(KEY, {});
export const getPrintScale = (s: PageSize) => getPrintScales()[s];
export const setPrintScale = (v: PrintScale) => ls.set(KEY, { ...getPrintScales(), [v.pageSize]: v });
export const scaleOk = (x: number, y: number) => Math.abs(x - 1) <= 0.01 && Math.abs(y - 1) <= 0.01;
