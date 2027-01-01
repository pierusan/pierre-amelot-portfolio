import { type ReactNode } from 'react';
import {
  RemoteImage,
  RemoteImageName,
} from '../_common/components/RemoteMedia/RemoteImage'; // Don't use ts paths remap here to play nicely with MDX Intellisense
import { cn } from '@/cn';

export function ProjectParagraphWithImages({
  imageNames,
  imageWidth,
  children,
  imageClassName,
}: {
  imageNames: RemoteImageName[];
  imageWidth: string;
  children: ReactNode;
  imageClassName?: string;
}) {
  return (
    <div>
      <div
        className={cn(
          'float-left pt-3xs pr-2xs',
          'flex flex-col gap-[0.25rem]',
          imageClassName
        )}
      >
        {imageNames.map((imageName) => (
          <RemoteImage
            key={imageName}
            earlyLoading
            sizes={imageWidth}
            name={imageName}
            style={{ width: imageWidth }}
          />
        ))}
      </div>

      {children}
    </div>
  );
}
