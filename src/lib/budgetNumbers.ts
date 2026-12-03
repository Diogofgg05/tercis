import {roundDecimal} from '../domain/decimal';

/** Matches PostgreSQL typmods. Invalid precision is rejected before saving. */
export const budgetNumbers={
 quantity:{places:3,min:0.001,max:9999999.999},
 unit_cost:{places:4,min:0,max:9999999999.9999},
 margin:{places:4,min:0,max:999999.9999},
 discount:{places:4,min:0,max:100},
 tax_rate:{places:2,min:0,max:100},
} as const;
export function validBudgetNumber(field:keyof typeof budgetNumbers,value:number):boolean{
 const rule=budgetNumbers[field];
 return Number.isFinite(value)&&value>=rule.min&&value<=rule.max&&roundDecimal(value,rule.places)===value;
}

/** Commit decimal text before displaying/quoting it, using the shared engine. */
export function commitBudgetQuantity(text:string,previous:number):number{
 const value=Number(text.trim().replace(',','.'));
 if(!Number.isFinite(value)||value<=0)return previous;
 const {min,max,places}=budgetNumbers.quantity;
 return Math.max(min,Math.min(max,roundDecimal(value,places)));
}
