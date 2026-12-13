/* eslint-disable @next/next/no-img-element */
import { memo, useEffect, useRef, useState, type ImgHTMLAttributes } from "react";

// Remember what has already been shown so remounts never flash a skeleton or refetch.
const done = new Set<string>();
const started = new Set<string>();
export function preload(src: string) {
  if (!src || done.has(src) || started.has(src)) return;
  started.add(src);
  const image = new Image();
  image.onload = () => done.add(src);
  image.src = src;
}
type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "loading"> & {
  src: string;
  priority?: boolean;
};
export const SmartImage = memo(function SmartImage({
  src,
  priority = false,
  alt = "",
  ...rest
}: Props) {
  const [ready, setReady] = useState(() => done.has(src));
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el?.complete && el.naturalWidth) done.add(src);
    setReady(done.has(src));
  }, [src]);
  const finish = () => {
    done.add(src);
    setReady(true);
  };
  return (
    <img
      ref={ref}
      {...rest}
      {...(priority ? ({ fetchpriority: "high" } as object) : {})}
      alt={alt}
      src={src}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      data-ready={ready}
      onLoad={finish}
      onError={finish}
    />
  );
});
