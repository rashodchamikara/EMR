import type { Response } from 'express';
import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Put, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { OrganizationContextGuard } from '../auth/guards/organization-context.guard';
import { ClinicalAmendmentDto, ClinicalContentDto, ClinicalReasonDto, ClinicalVersionDto } from './clinical.dto';
import { ClinicalService } from './clinical.service';
@ApiTags('Clinical documentation') @ApiBearerAuth()
@Controller('organizations/:organizationId/encounters/:encounterId/clinical') @UseGuards(OrganizationContextGuard)
export class ClinicalController {
  constructor(private readonly service:ClinicalService){}
  @Get() @RequirePermissions('encounters.read','clinical.read') @Header('Cache-Control','no-store')
  read(@Param('organizationId',ParseUUIDPipe) org:string,@Param('encounterId',ParseUUIDPipe) id:string,@Res() response:Response){return this.service.read(org,id).then(row=>response.json(row ?? null));}
  @Put() @RequirePermissions('encounters.read','clinical.read','clinical.write') @Header('Cache-Control','no-store')
  save(@Param('organizationId',ParseUUIDPipe) org:string,@Param('encounterId',ParseUUIDPipe) id:string,@Body() dto:ClinicalContentDto,@CurrentUser() actor:AuthenticatedUser){return this.service.save(org,id,dto,actor);}
  @Post('sign') @RequirePermissions('encounters.read','clinical.read','clinical.sign') @Header('Cache-Control','no-store')
  sign(@Param('organizationId',ParseUUIDPipe) org:string,@Param('encounterId',ParseUUIDPipe) id:string,@Body() dto:ClinicalVersionDto,@CurrentUser() actor:AuthenticatedUser){return this.service.sign(org,id,dto,actor);}
  @Post('amend') @RequirePermissions('encounters.read','clinical.read','clinical.sign') @Header('Cache-Control','no-store')
  amend(@Param('organizationId',ParseUUIDPipe) org:string,@Param('encounterId',ParseUUIDPipe) id:string,@Body() dto:ClinicalAmendmentDto,@CurrentUser() actor:AuthenticatedUser){return this.service.amend(org,id,dto,actor);}
  @Post('entered-in-error') @RequirePermissions('encounters.read','clinical.read','clinical.error') @Header('Cache-Control','no-store')
  error(@Param('organizationId',ParseUUIDPipe) org:string,@Param('encounterId',ParseUUIDPipe) id:string,@Body() dto:ClinicalReasonDto,@CurrentUser() actor:AuthenticatedUser){return this.service.error(org,id,dto,actor);}
}
