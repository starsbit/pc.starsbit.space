// PNG user avatars matching server/validation.py ALLOWED_AVATARS.

export const AVATAR_LIST = [
  { id: 'saber', label: 'Saber' },
  { id: 'rin', label: 'Rin' },
  { id: 'sakura', label: 'Sakura' },
  { id: 'duck', label: 'Home' },
  { id: 'dog', label: 'Artist' },
  { id: 'butterfly', label: 'Butterfly' },
  { id: 'astronaut', label: 'Explorer' },
  { id: 'chess', label: 'Minesweeper' },
  { id: 'soccer', label: 'Gold Star' },
  { id: 'guitar', label: 'Music' },
  { id: 'cat', label: 'Buddies' },
];

export const MOOD_LIST = [
  { id: 'happy', label: 'Happy', emoji: '(≧▽≦)' },
  { id: 'calm', label: 'Calm', emoji: '(´ー｀)' },
  { id: 'excited', label: 'Excited', emoji: '٩(ˊᗜˋ*)و' },
  { id: 'sad', label: 'Sad', emoji: '(╥﹏╥)' },
  { id: 'anxious', label: 'Anxious', emoji: '(；・∀・)' },
  { id: 'angry', label: 'Angry', emoji: '(＃｀д´)ﾉ' },
  { id: 'shy', label: 'Shy', emoji: '(⁄ ⁄•⁄ω⁄•⁄ ⁄)' },
];

const VALID_IDS = new Set(AVATAR_LIST.map((a) => a.id));

export function createAvatarElement(avatarId) {
  const key = VALID_IDS.has(avatarId) ? avatarId : 'duck';
  const img = document.createElement('img');
  img.src = `assets/avatars/${key}.png`;
  img.alt = '';
  img.width = 48;
  img.height = 48;
  img.setAttribute('aria-hidden', 'true');
  return img;
}
