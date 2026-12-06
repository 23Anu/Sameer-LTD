export const MESSAGE_PROVIDER = Symbol('MESSAGE_PROVIDER');

export type MessageChannel = 'SMS' | 'WHATSAPP';

export interface SendMessageInput {
  to: string;
  body: string;
  channel: MessageChannel;
  templateId?: string;
}

export interface SendMessageResult {
  providerRef: string;
  status: 'SENT' | 'STUBBED' | 'FAILED';
}

export interface MessageProvider {
  send(input: SendMessageInput): Promise<SendMessageResult>;
}
