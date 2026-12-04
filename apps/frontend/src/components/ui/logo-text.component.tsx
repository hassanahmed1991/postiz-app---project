import Image from 'next/image';

export const LogoTextComponent = () => (
  <span className="ocoda-logo" dir="ltr" aria-label="Ocoda" role="img">
    <Image src="/ocoda-mark.png" alt="" width={48} height={48} unoptimized />
    <span aria-hidden="true">ocoda</span>
  </span>
);
