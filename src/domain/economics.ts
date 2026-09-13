import { z } from "zod";
import { scopeSchema } from "./tasks";
export const currencies=['USD','EUR','GBP','NGN','KES','ZAR','GHS','UGX','TZS'] as const;
export const expenseCategories=['feed','livestock_purchase','medication','veterinary','labour','electricity','fuel','maintenance','equipment','transport','housing','sanitation','miscellaneous'];
export const revenueCategories=['livestock_sale','egg_sale','milk_sale','meat_sale','breeding','manure','byproduct','service','miscellaneous'];
export const moneySchema=z.string().regex(/^(0|[1-9]\d{0,15})(\.\d{1,2})?$/,'Use a positive decimal amount with at most two decimal places').refine(v=>/[1-9]/.test(v),'Amount must be positive');
export const economicSchema=scopeSchema.extend({id:z.uuid(),cycleId:z.uuid().nullable(),kind:z.enum(['expense','revenue']),category:z.string().regex(/^[a-z][a-z0-9_]{0,63}$/),amount:moneySchema,currency:z.enum(currencies),quantity:z.string().regex(/^(0|[1-9]\d{0,13})(\.\d{1,4})?$/).refine(v=>/[1-9]/.test(v)).nullable(),unit:z.string().trim().min(1).max(40).nullable(),description:z.string().trim().min(1).max(2000),occurredAt:z.iso.datetime().refine(v=>Date.parse(v)<=Date.now(),'Date cannot be in the future')}).strict().refine(v=>!v.penId || !!v.zoneId,'A pen requires a zone').refine(v=>(v.quantity===null)===(v.unit===null),'Quantity and unit must be supplied together');
export const reversalSchema=z.object({id:z.uuid(),recordId:z.uuid(),reason:z.string().trim().min(1).max(2000)}).strict();
