import Image from 'next/image';

/** The em power logo at the top of every payment screen, in black or white to suit the theme. */
export default function Logo() {
  return (
    <div className="mx-auto mb-4 w-[84px]">
      <Image src="/brand/logo-em-power-black.png" alt="empower" width={84} height={60} priority className="block h-auto w-full dark:hidden" />
      <Image src="/brand/logo-em-power-white.png" alt="empower" width={84} height={60} priority className="hidden h-auto w-full dark:block" />
    </div>
  );
}
