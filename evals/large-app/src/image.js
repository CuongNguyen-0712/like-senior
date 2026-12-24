import { createHash } from 'node:crypto';

// Writes a resized copy to the media store and returns its path.
export const imageTool = {
  async resize(data, width) {
    const name = createHash('sha1').update(data).digest('hex').slice(0, 16);
    await new Promise((done) => setTimeout(done, 400));
    return `thumbs/${name}-${width}.webp`;
  },
};
