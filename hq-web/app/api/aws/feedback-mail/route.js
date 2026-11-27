import {feedbackProxy} from '../../../../lib/aws-feedback-proxy.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const handle=feedbackProxy(true);
export {handle as GET,handle as POST};
