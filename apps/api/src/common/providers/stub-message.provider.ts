import { Injectable, Logger } from '@nestjs/common';
import {
  MessageProvider,
  SendMessageInput,
  SendMessageResult,
} from '../interfaces/message.provider.interface';

@Injectable()
export class StubMessageProvider implements MessageProvider {
  private readonly logger = new Logger(StubMessageProvider.name);

  async send(input: SendMessageInput): Promise<SendMessageResult> {
    const ref = `${input.channel.toLowerCase()}-stub-${Date.now()}`;
    // Never log sensitive OTP/tokens in production; dev stub logs masked recipient only
    const maskedTo = input.to.length > 4 ? `***${input.to.slice(-4)}` : '***';
    this.logger.log(`[${input.channel} STUB] to=${maskedTo} ref=${ref}`);
    return {
      providerRef: ref,
      status: 'STUBBED',
    };
  }
}
