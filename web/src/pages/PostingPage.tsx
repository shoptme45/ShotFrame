import Posting from '../Posting';
import type { Job } from '../types';

export interface PostingPageProps {
  jobs: Job[];
  onConnect: () => void;
  onOpenClip: (jobId: string, clipId: string) => void;
  initialEditPostId?: string | null;
  onClearInitialEditPost?: () => void;
}

export function PostingPage(props: PostingPageProps) {
  return <Posting {...props} />;
}

export default PostingPage;
