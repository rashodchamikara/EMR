export type AvailabilityFacility={id:string;name:string;timezone:string};
export type AvailabilityPractitioner={id:string;membership:{user:{firstName:string;lastName:string}}};
export type AvailabilityEntry={id:string;kind:'AVAILABLE'|'UNAVAILABLE';startsAt:string;endsAt:string;note:string;localStart:string;localEnd:string};
export type AvailabilityCalendar={version:number;facility:AvailabilityFacility;entries:AvailabilityEntry[];bookings:{id:string;number:string;startsAt:string;endsAt:string;status:string;covered:boolean}[];bookingsTruncated:boolean};
export const facilityDate=(value:string|Date,zone:string)=>{
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value)).map(p=>[p.type,p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};
export const shiftDate=(date:string,days:number)=>new Date(Date.parse(date+'T12:00:00Z')+days*86400000).toISOString().slice(0,10);
export const nextMonth=(month:string,step:number)=>{const d=new Date(month+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+step);return d.toISOString().slice(0,7);};
