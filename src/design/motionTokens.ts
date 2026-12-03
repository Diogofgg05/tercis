import {tercisUI,uiDuration} from './tercis-ui';
export const studioMotion={duration:uiDuration.normal,ease:tercisUI.motion.ease as [number,number,number,number]};
export const studioSpring={type:'spring' as const,stiffness:tercisUI.motion.stiffness,damping:tercisUI.motion.damping,mass:tercisUI.motion.mass};
