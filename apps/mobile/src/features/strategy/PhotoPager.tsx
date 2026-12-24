import React, { useEffect, useRef, useState } from "react";
import { Image, ScrollView, View } from "react-native";
import type { Palette } from "../../core/types";
import { useLayout } from "../../components/layout";

export function PhotoPager({
  theme,
  photos,
  label,
  index,
  onIndex,
}: {
  theme: Palette;
  photos: { id: string; uri: string }[];
  label: string;
  index: number;
  onIndex: (index: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const { height } = useLayout();
  const scroller = useRef<ScrollView>(null);
  useEffect(() => {
    if (width) scroller.current?.scrollTo({ x: index * width, animated: false });
  }, [width]);
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ gap: 8 }}>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEnabled={photos.length > 1}
        onMomentumScrollEnd={(event) =>
          width && onIndex(Math.round(event.nativeEvent.contentOffset.x / width))
        }
        style={{ borderRadius: 16 }}
      >
        {photos.map((photo, position) => (
          <Image
            key={photo.id}
            source={{ uri: photo.uri }}
            accessibilityLabel={`${label} ${position + 1} of ${photos.length}`}
            resizeMode="contain"
            style={{
              width: width || "100%",
              height: Math.min(((width || 320) * 3) / 4, height * 0.55),
              backgroundColor: theme.panel,
            }}
          />
        ))}
      </ScrollView>
      {photos.length > 1 ? (
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
          {photos.map((photo, position) => (
            <View
              key={photo.id}
              style={{
                width: position === index ? 18 : 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: position === index ? theme.tint : theme.line,
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}
