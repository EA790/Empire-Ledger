/** The shipped campaign bundle, typed for the loader fixtures. */
import alexander from '../../data/stories/alexander.json';
import napoleon from '../../data/stories/napoleon.json';
import muhammadAli from '../../data/stories/muhammad_ali.json';
import type { StoriesData } from '../../src/data/storySchema';

const stories = {
  version: 1,
  stories: [alexander, napoleon, muhammadAli],
} as unknown as StoriesData;

export default stories;
