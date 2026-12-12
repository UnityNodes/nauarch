import { buildGrid } from "./heightGrid";

const grid = buildGrid();
(self as unknown as Worker).postMessage(grid, [grid.data.buffer]);
