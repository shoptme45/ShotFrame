import Automation from '../Automation';
import type { EditTemplate } from '../types';

export interface AutomationPageProps {
  templates: EditTemplate[];
  cachedModels: string[];
  onOpenJob: (id: string) => void;
  onOpenClip: (jobId: string, clipId: string) => void;
  onEditPost?: (postId: string) => void;
}

export function AutomationPage(props: AutomationPageProps) {
  return <Automation {...props} />;
}

export default AutomationPage;
