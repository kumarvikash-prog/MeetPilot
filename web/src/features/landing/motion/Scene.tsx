import { useEffect, useRef, type ComponentPropsWithoutRef } from 'react';
import { useInView } from './useInView';

type Props = ComponentPropsWithoutRef<'section'> & {
  onEnter?: () => void;
};

export function Scene({ className = '', onEnter, ...rest }: Props) {
  const [ref, inView] = useInView<HTMLElement>();
  const onEnterRef = useRef(onEnter);
  onEnterRef.current = onEnter;

  useEffect(() => {
    if (inView) onEnterRef.current?.();
  }, [inView]);

  return (
    <section
      ref={ref}
      className={`mp-scene ${inView ? 'is-in' : ''} ${className}`.trim()}
      {...rest}
    />
  );
}
