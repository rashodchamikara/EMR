import { AvailabilityService } from '../availability/availability.service';
import { AvailableSlotsDto } from '../availability/availability.dto';
import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { OrganizationContextGuard } from '../auth/guards/organization-context.guard';
import { AppointmentQueryDto, AppointmentStatusDto, CreateAppointmentDto, FacilityQueryDto, PatientLookupDto, UpdateAppointmentDto } from './dto/appointment.dto';
import { AppointmentsService } from './appointments.service';
@ApiTags('Appointments') @ApiBearerAuth()
@Controller('organizations/:organizationId/appointments') @UseGuards(OrganizationContextGuard)
export class AppointmentsController {
  constructor(private readonly service: AppointmentsService,private readonly availability:AvailabilityService) {}
  @Get('available-slots') @RequirePermissions('appointments.read') @Header('Cache-Control','no-store')
  slots(@Param('organizationId',ParseUUIDPipe) org:string,@Query() q:AvailableSlotsDto){return this.availability.slots(org,q);}
  @Get('facilities') @RequirePermissions('appointments.read') @Header('Cache-Control','no-store')
  facilities(@Param('organizationId',ParseUUIDPipe) org: string) { return this.service.facilities(org); }
  @Get('resources') @RequirePermissions('appointments.read') @Header('Cache-Control','no-store')
  resources(@Param('organizationId',ParseUUIDPipe) org: string, @Query() q: FacilityQueryDto) { return this.service.resources(org,q.facilityId); }
  @Get('patient-options') @RequirePermissions('appointments.read') @Header('Cache-Control','no-store')
  patients(@Param('organizationId',ParseUUIDPipe) org: string,@Query() q: PatientLookupDto) { return this.service.patients(org,q.search,q.page); }
  @Get('queue') @RequirePermissions('appointments.read') @Header('Cache-Control','no-store')
  @ApiOperation({summary: 'Facility waiting queue ordered by check-in, including unfinished prior-day visits'})
  queue(@Param('organizationId',ParseUUIDPipe) org: string,@Query() q: FacilityQueryDto) { return this.service.queue(org,q.facilityId); }
  @Get() @RequirePermissions('appointments.read') @Header('Cache-Control','no-store')
  list(@Param('organizationId',ParseUUIDPipe) org: string,@Query() q: AppointmentQueryDto) { return this.service.list(org,q); }
  @Get(':id') @RequirePermissions('appointments.read') @Header('Cache-Control','no-store')
  one(@Param('organizationId',ParseUUIDPipe) org: string,@Param('id',ParseUUIDPipe) id: string) { return this.service.one(org,id); }
  @Post() @RequirePermissions('appointments.read','appointments.create') @Header('Cache-Control','no-store')
  create(@Param('organizationId',ParseUUIDPipe) org: string,@Body() dto: CreateAppointmentDto,@CurrentUser() actor: AuthenticatedUser) { return this.service.create(org,dto,actor); }
  @Put(':id') @RequirePermissions('appointments.read','appointments.update') @Header('Cache-Control','no-store')
  update(@Param('organizationId',ParseUUIDPipe) org: string,@Param('id',ParseUUIDPipe) id: string,@Body() dto: UpdateAppointmentDto,@CurrentUser() actor: AuthenticatedUser) { return this.service.update(org,id,dto,actor); }
  @Patch(':id/status') @RequirePermissions('appointments.read','appointments.update') @Header('Cache-Control','no-store')
  status(@Param('organizationId',ParseUUIDPipe) org: string,@Param('id',ParseUUIDPipe) id: string,@Body() dto: AppointmentStatusDto,@CurrentUser() actor: AuthenticatedUser) { return this.service.status(org,id,dto,actor); }
}
