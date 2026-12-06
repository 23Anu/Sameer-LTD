import { ArgumentsHost, BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';

describe('AllExceptionsFilter', () => {
  it('formats standard HttpException as { code, message, details }', () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ method: 'GET', url: '/test' }),
      }),
    } as unknown as ArgumentsHost;

    const filter = new AllExceptionsFilter();
    filter.catch(
      new HttpException(
        { code: 'OUTSIDE_GEOFENCE', message: 'You are 500m away', details: { distanceM: 500 } },
        HttpStatus.UNPROCESSABLE_ENTITY,
      ),
      host,
    );

    expect(status).toHaveBeenCalledWith(422);
    expect(json).toHaveBeenCalledWith({
      code: 'OUTSIDE_GEOFENCE',
      message: 'You are 500m away',
      details: { distanceM: 500 },
    });
  });

  it('formats validation array errors as VALIDATION_ERROR', () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ method: 'POST', url: '/test' }),
      }),
    } as unknown as ArgumentsHost;

    const filter = new AllExceptionsFilter();
    filter.catch(new BadRequestException(['phone must be valid']), host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: ['phone must be valid'],
    });
  });
});
