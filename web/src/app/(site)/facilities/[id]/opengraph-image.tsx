import { shareImageResponse, shareImages, type ShareImageProps } from "@/app/_site/share-images";

export async function generateImageMetadata({ params }: { params: { id?: string } }) {
  return shareImages("facility", params.id);
}

export default async function Image(props: ShareImageProps) {
  return shareImageResponse("facility", props);
}
