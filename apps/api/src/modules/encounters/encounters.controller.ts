import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { OrganizationContextGuard } from '../auth/guards/organization-context.guard';
import { CreateEncounterDto, EncounterFacilityQueryDto, EncounterPatientQueryDto, EncounterStatusDto, QueryEncountersDto, UpdateEncounterDto } from './dto/encounter.dto';
import { EncountersService } from './encounters.service';
@ApiTags('Encounters') @ApiBearerAuth()
@Controller('organizations/:organizationId/encounters') @UseGuards(OrganizationContextGuard)
export class EncountersController {
  constructor(private readonly service:EncountersService){}
  @Get('facilities') @RequirePermissions('encounters.read') @Header('Cache-Control','no-store')
  facilities(@Param('organizationId',ParseUUIDPipe) org:string){return this.service.facilities(org);}
  @Get('resources') @RequirePermissions('encounters.read') @Header('Cache-Control','no-store')
  resources(@Param('organizationId',ParseUUIDPipe) org:string,@Query() q:EncounterFacilityQueryDto){return this.service.resources(org,q.facilityId);}
  @Get('patient-options') @RequirePermissions('encounters.read') @Header('Cache-Control','no-store')
  patients(@Param('organizationId',ParseUUIDPipe) org:string,@Query() q:EncounterPatientQueryDto){return this.service.patients(org,q.search,q.page);}
  @Get('appointment-options') @RequirePermissions('encounters.read') @Header('Cache-Control','no-store')
  appointments(@Param('organizationId',ParseUUIDPipe) org:string,@Query() q:EncounterFacilityQueryDto){return this.service.appointments(org,q.facilityId,q.page,q.search);}
  @Get() @RequirePermissions('encounters.read') @Header('Cache-Control','no-store')
  list(@Param('organizationId',ParseUUIDPipe) org:string,@Query() q:QueryEncountersDto){return this.service.list(org,q);}
  @Get('appointment-context/:id') @RequirePermissions('encounters.read') @Header('Cache-Control','no-store')
  context(@Param('organizationId',ParseUUIDPipe) org:string,@Param('id',ParseUUIDPipe) id:string){return this.service.appointmentContext(org,id);}
  @Get(':id') @RequirePermissions('encounters.read') @Header('Cache-Control','no-store')
  one(@Param('organizationId',ParseUUIDPipe) org:string,@Param('id',ParseUUIDPipe) id:string){return this.service.one(org,id);}
  @Post() @RequirePermissions('encounters.read','encounters.create') @Header('Cache-Control','no-store')
  create(@Param('organizationId',ParseUUIDPipe) org:string,@Body() dto:CreateEncounterDto,@CurrentUser() actor:AuthenticatedUser){return this.service.create(org,dto,actor);}
  @Put(':id') @RequirePermissions('encounters.read','encounters.update') @Header('Cache-Control','no-store')
  update(@Param('organizationId',ParseUUIDPipe) org:string,@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateEncounterDto,@CurrentUser() actor:AuthenticatedUser){return this.service.update(org,id,dto,actor);}
  @Patch(':id/status') @RequirePermissions('encounters.read','encounters.update') @Header('Cache-Control','no-store')
  status(@Param('organizationId',ParseUUIDPipe) org:string,@Param('id',ParseUUIDPipe) id:string,@Body() dto:EncounterStatusDto,@CurrentUser() actor:AuthenticatedUser){return this.service.status(org,id,dto,actor);}
}
