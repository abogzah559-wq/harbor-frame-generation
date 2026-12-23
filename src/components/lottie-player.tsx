import { useEffect, useRef } from "react";
import { playLottie } from "@/lib/lottie";

type Props = {
  data: object;
  className?: string;
  loop?: boolean;
  autoplay?: boolean;
  speed?: number;
};

export function LottiePlayer({ data, className, loop = true, autoplay = true, speed = 1 }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    return playLottie({ container: ref.current, loop, autoplay, animationData: data }, (anim) => anim.setSpeed(speed));
  }, [data, loop, autoplay, speed]);

  return <div ref={ref} className={className} aria-hidden />;
}
