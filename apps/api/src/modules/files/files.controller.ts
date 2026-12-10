import { Controller, ForbiddenException, Get, Inject, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { STORAGE_SERVICE, StorageService } from '../../common/interfaces/storage.service.interface';
import { LocalDiskStorageService } from '../../common/providers/local-disk-storage.service';

@ApiTags('Files')
@Controller('files')
export class FilesController {
  constructor(@Inject(STORAGE_SERVICE) private readonly storageService: StorageService) {}

  @Get('signed')
  @Public()
  @ApiOperation({ summary: 'Download private file via short-lived HMAC signed URL' })
  @ApiQuery({ name: 'key', required: true })
  @ApiQuery({ name: 'exp', required: true })
  @ApiQuery({ name: 'sig', required: true })
  async serveSignedFile(
    @Query('key') key: string,
    @Query('exp') exp: string,
    @Query('sig') sig: string,
    @Res() res: Response,
  ): Promise<void> {
    if (!(this.storageService instanceof LocalDiskStorageService)) {
      throw new ForbiddenException({
        code: 'SIGNED_PROXY_DISABLED',
        message: 'Local signed file serving is disabled when STORAGE_DRIVER=s3',
      });
    }

    const { buffer, contentType } = await this.storageService.readLocalObject(key, exp, sig);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.send(buffer);
  }
}
