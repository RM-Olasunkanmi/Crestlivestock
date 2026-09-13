import {it,expect} from 'vitest';
import {readingHealth,deviceHealth,channelSchema,ingestionSchema,layoutSchema} from '../src/domain/sensors';
import {moneySchema} from '../src/domain/economics';
import {cycleTransitions} from '../src/domain/cycles';
import {geometrySchema} from '../src/domain/geography';
const limits={warning_low:10,warning_high:30,critical_low:5,critical_high:35};const now=Date.now();
it('stale and offline readings cannot report healthy or current threshold alerts',()=>{
 expect(readingHealth({value:40,quality:'valid',observed_at:new Date(now-15*60000)},limits,15,60,now)).toBe('stale');
 expect(readingHealth({value:20,quality:'valid',observed_at:new Date(now-60*60000)},limits,15,60,now)).toBe('offline');
});
it('inclusive thresholds and quality produce explainable states',()=>{
 for(const [value,status] of [[20,'healthy'],[30,'warning'],[35,'critical'],[5,'critical'],[10,'warning']] as const)expect(readingHealth({value,quality:'valid',observed_at:new Date(now)},limits,15,60,now)).toBe(status);
 expect(readingHealth(null,limits,15,60,now)).toBe('unknown');expect(readingHealth({value:20,quality:'suspect',observed_at:new Date(now)},limits,15,60,now)).toBe('unknown');
 expect(deviceHealth(['healthy','stale'],'installed')).toBe('stale');expect(deviceHealth(['healthy'],'maintenance')).toBe('offline');
});
it('unknown configuration and impossible limits never imply healthy',()=>{
 expect(readingHealth({value:20,quality:'valid',observed_at:new Date(now)},{warning_low:null,warning_high:null,critical_low:null,critical_high:null},15,60,now)).toBe('unknown');
 expect(channelSchema.safeParse({sensorId:crypto.randomUUID(),metric:'temperature',unit:'C',warningLow:20,warningHigh:10,criticalLow:null,criticalHigh:null}).success).toBe(false);
 expect(ingestionSchema.safeParse(Array(201).fill({})).success).toBe(false);
});
it('money rejects negative, exponent and excessive precision inputs',()=>{
 for(const value of ['-1','1e3','0','0.00','1.234','NaN','Infinity','1abc'])expect(moneySchema.safeParse(value).success).toBe(false);
 expect(moneySchema.parse('100.25')).toBe('100.25');
});
it('cycle terminal states cannot escape and grid size is bounded',()=>{
 expect(cycleTransitions.completed).toEqual([]);expect(cycleTransitions.cancelled).toEqual([]);
 expect(layoutSchema.safeParse({penId:crypto.randomUUID(),lengthM:10000,widthM:10000,heightM:null,gridIntervalM:0.001,originDescription:'Door',orientationDegrees:0,referenceLabel:'Local'}).success).toBe(false);
});
it('GIS rejects fabricated ranges, open rings, zero areas and self-intersections',()=>{
 expect(geometrySchema.safeParse({type:'Point',coordinates:[200,0]}).success).toBe(false);
 expect(geometrySchema.safeParse({type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,1]]]}).success).toBe(false);
 expect(geometrySchema.safeParse({type:'Polygon',coordinates:[[[0,0],[2,2],[0,2],[2,0],[0,0]]]}).success).toBe(false);
 expect(geometrySchema.safeParse({type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,0]]]}).success).toBe(true);
});
