import { shareImageResponse, shareImages, type ShareImageProps } from "@/app/_site/share-images";

export async function generateImageMetadata({ params }: { params: { id?: string } }) {
  return shareImages("event", params.id);
}

export default async function Image(props: ShareImageProps) {
  return shareImageResponse("event", props);
}
