import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
export const encounterInclude = {
  patient:{select:{id:true,firstName:true,lastName:true,medicalRecordNumber:true}},
  facility:{select:{id:true,name:true}}, department:{select:{id:true,name:true}},
  practitioner:{select:{id:true,membership:{select:{user:{select:{firstName:true,lastName:true}}}}}},
  appointment:{select:{id:true,number:true,status:true,startsAt:true}},
  participants:{include:{practitioner:{select:{id:true,membership:{select:{user:{select:{firstName:true,lastName:true}}}}}}}},
} satisfies Prisma.EncounterInclude;
export const publicEncounter=<T extends {requestId:string;requestHash:string}>(row:T)=>{const {requestId:_id,requestHash:_hash,...rest}=row;return rest;};
@Injectable()
export class EncountersRepository {
  constructor(readonly db:PrismaService){}
  async transaction<T>(org:string,work:(tx:Prisma.TransactionClient)=>Promise<T>):Promise<T>{
    for(let attempt=0;;attempt++)try{
      return await this.db.$transaction(async tx=>{
        if(!await tx.organization.findFirst({where:{id:org,status:'ACTIVE'},select:{id:true}}))throw new BadRequestException('An active organization is required.');
        // Same locking row as Sprint 7: appointment and encounter mutations share one lock order.
        await tx.appointmentNumberSequence.upsert({where:{organizationId:org},create:{organizationId:org},update:{nextValue:{increment:0}}});
        return work(tx);
      },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,maxWait:10000,timeout:15000});
    }catch(error){
      const code=(error as {code?:string}).code;
      if(attempt<2&&(code==='P2034'||code==='P2002'))continue;
      if(code==='P2034'||code==='P2002')throw new ConflictException('Concurrent visit change. Refresh and retry.');
      throw error;
    }
  }
  async list(where:Prisma.EncounterWhereInput,page:number,limit:number){
    const [rows,total]=await this.db.$transaction([this.db.encounter.findMany({where,include:encounterInclude,orderBy:[{createdAt:'desc'},{id:'desc'}],skip:(page-1)*limit,take:limit}),this.db.encounter.count({where})],{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
    return {data:rows.map(publicEncounter),meta:{page,limit,total,totalPages:Math.ceil(total/limit)}};
  }
  one(org:string,id:string){return this.db.encounter.findFirst({where:{id,organizationId:org},include:{...encounterInclude,events:{orderBy:{version:'asc'}}}});}
}
