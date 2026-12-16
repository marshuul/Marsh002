import type { AgentResponsePart } from "@marsh002/core";
/** Types for the archive feature. */

export interface ArchivedResponse {
  archive_event_id: string;
  message_id: string;
  conversation_id: string;
  conversation_name: string;
  user_id: string;
  user_prompt_content: string;
  /** Epoch milliseconds. */
  user_prompt_timestamp: number;
  ai_response_content: string;
  ai_response_parts?: AgentResponsePart[];
  /** Epoch milliseconds. */
  ai_response_timestamp: number;
  is_archived: boolean;
  /** Epoch milliseconds. */
  archived_at_timestamp: number;
}
