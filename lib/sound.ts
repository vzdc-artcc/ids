export type Sound = 'new_message' | 'release_time_update';

export const playSound = (name: Sound) => {
    // Browsers reject autoplay until the user has interacted with the page.
    new Audio(`/sound/${name}.mp3`).play().catch((error) => console.warn('Could not play sound:', error));
}
