import { diskStore } from "@/lib/disk-store";

/** The pictures kept on disk. */
const pictures = diskStore<Blob>("harbor-images", {
  bytes: 300 * 1024 * 1024,
  entries: 6000,
  one: 8 * 1024 * 1024,
  size: (blob) => blob.size,
  whole: (blob) => blob instanceof Blob && blob.size > 0,
});

export const storeReady = pictures.ready;
export const onDisk = pictures.has;
export const picturesFilled = pictures.filled;
export const ageOnDisk = pictures.age;
export const readPicture = pictures.read;
export const writePicture = pictures.write;
export const dropPictures = pictures.drop;
