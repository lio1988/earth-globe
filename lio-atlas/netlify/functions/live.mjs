import { createGateway } from '../../gateway/live.js';

const handle = createGateway();

export default request => handle(request);

export const config = { path: '/api/live/*' };
