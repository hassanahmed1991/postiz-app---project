import Image from 'next/image';

export const Logo = () => (
  <Image
    src="/ocoda-icon.png"
    alt="Ocoda"
    width={48}
    height={48}
    className="shrink-0"
    unoptimized
  />
);
