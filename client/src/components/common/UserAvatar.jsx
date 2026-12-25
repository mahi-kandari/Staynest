import React from 'react';
import { avatarPalette, isCustomAvatar, profileInitial } from '../../utils/profile';

// One avatar everywhere (navbar, profile header, host card): the
// uploaded photo when there is one, otherwise the pastel initial
// circle. Size/typography come from className so each surface keeps
// its own scale.
const UserAvatar = ({ name, avatar, seed, className = 'h-10 w-10 text-base' }) => {
  if (isCustomAvatar(avatar)) {
    return (
      <img
        src={avatar}
        alt={name ? `${name}'s profile photo` : 'Profile photo'}
        className={`${className} shrink-0 rounded-full object-cover`}
      />
    );
  }
  const palette = avatarPalette(seed || name);
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: palette.background, color: palette.color }}
      className={`${className} flex shrink-0 items-center justify-center rounded-full font-semibold`}
    >
      {profileInitial(name)}
    </span>
  );
};

export default UserAvatar;
