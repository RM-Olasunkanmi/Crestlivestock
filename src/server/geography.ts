import { z } from 'zod';
import { geoFeatureSchema,type Geometry } from '../domain/geography';
import { OperationScope } from './operation-scope';
export type GeoFeature={id:string;farm_id:string;zone_id:string|null;pen_id:string|null;name:string;feature_type:string;geometry:Geometry;srid:number;source:string;acquired_at:Date;capture_method:string;accuracy_m:number|null;created_at:Date};
export class GeographyService extends OperationScope {
 async record(input:unknown){const v=geoFeatureSchema.parse(input);return this.scoped('spatial.manage',async tx=>{await this.scope(tx,v);return (await tx.query<GeoFeature>('INSERT INTO farm_geo_features(id,organization_id,farm_id,zone_id,pen_id,name,feature_type,geometry,srid,source,acquired_at,capture_method,accuracy_m,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *',[v.id,this.organizationId,v.farmId,v.zoneId,v.penId,v.name,v.featureType,JSON.stringify(v.geometry),v.srid,v.source,v.acquiredAt,v.captureMethod,v.accuracyM,this.userId]))[0];});}
 async list(farmId:string){z.uuid().parse(farmId);return this.scoped(null,tx=>tx.query<GeoFeature>('SELECT * FROM farm_geo_features WHERE farm_id=$1 ORDER BY created_at DESC,id LIMIT 100',[farmId]));}
}
