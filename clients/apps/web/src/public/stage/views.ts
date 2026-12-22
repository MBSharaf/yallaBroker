import above from './above.json';
import abovePicture from './above.webp';
import close from './close.json';
import closePicture from './close.webp';
import entrance from './entrance.json';
import entrancePicture from './entrance.webp';
import front from './front.json';
import frontPicture from './front.webp';
import roof from './roof.json';
import roofPicture from './roof.webp';
import side from './side.json';
import sidePicture from './side.webp';

export interface Sketch {
  width: number;
  height: number;
  /** Thin measuring lines around the building. */
  guides: string;
  /** Edges of the building, seen from the camera of the picture. */
  edges: string;
  labels: (string | number)[][];
}

export interface StageView {
  picture: string;
  sketch: Sketch;
  /** How far the top of the picture fades out, for views that cut the building. */
  fade?: string;
}

/** Our own 3D model from six sides. The lines come from the same camera as each picture. */
export const VIEWS = {
  front: { picture: frontPicture, sketch: front },
  above: { picture: abovePicture, sketch: above },
  close: { picture: closePicture, sketch: close, fade: '14%' },
  roof: { picture: roofPicture, sketch: roof },
  side: { picture: sidePicture, sketch: side },
  entrance: { picture: entrancePicture, sketch: entrance, fade: '14%' },
} satisfies Record<string, StageView>;

export type StageName = keyof typeof VIEWS;
