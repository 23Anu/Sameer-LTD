import { ArgumentMetadata, BadRequestException, ValidationPipe } from '@nestjs/common';
import { AttendanceDayStatus } from '@prisma/client';
import { ManualAttendanceDto, PunchAttendanceDto } from './attendance.dto';

describe('Attendance DTOs with main.ts ValidationPipe', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  });

  const punchMeta: ArgumentMetadata = {
    type: 'body',
    metatype: PunchAttendanceDto,
    data: '',
  };

  it('parses multipart string mock_flag="false" as boolean false and "true" as true', async () => {
    const validCheckIn = await pipe.transform(
      {
        lat: '18.5204',
        lng: '73.8567',
        accuracy: '12.5',
        mock_flag: 'false',
        device_id: 'pwa-1',
        idem_key: 'idem-0001',
      },
      punchMeta,
    );
    expect(validCheckIn.mock_flag).toBe(false);
    expect(typeof validCheckIn.mock_flag).toBe('boolean');

    const mockedCheckIn = await pipe.transform(
      {
        lat: '18.5204',
        lng: '73.8567',
        accuracy: '12.5',
        mock_flag: 'true',
        device_id: 'pwa-1',
        idem_key: 'idem-0002',
      },
      punchMeta,
    );
    expect(mockedCheckIn.mock_flag).toBe(true);
  });

  it('rejects non-boolean mock_flag string', async () => {
    await expect(
      pipe.transform(
        {
          lat: '18.5204',
          lng: '73.8567',
          accuracy: '12.5',
          mock_flag: 'maybe',
          device_id: 'pwa-1',
          idem_key: 'idem-0003',
        },
        punchMeta,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects ManualAttendanceDto when reason is shorter than 10 chars', async () => {
    await expect(
      pipe.transform(
        {
          userId: '50000000-0000-4000-8000-000000000001',
          date: '2026-12-10',
          dayStatus: AttendanceDayStatus.PRESENT,
          reason: 'too short',
        },
        { type: 'body', metatype: ManualAttendanceDto, data: '' },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
