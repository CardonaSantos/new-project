import {describe,expect,it,vi} from 'vitest';
import {Prisma} from '../../../../generated/prisma/client.js';
import type {PrismaService} from '../../../../infrastructure/database/prisma/prisma.service.js';
import type {Principal} from '../../../auth/application/auth.service.js';
import {PaymentsStore} from './payments.store.js';
import type {CashStore} from './cash.store.js';
const actor={id:'cashier-1'} as Principal;
const D=(v:string)=>new Prisma.Decimal(v);
function context(over:{pagos?:number}={}){
 const lines=[
  {id:'cl-1',cuentaId:'acc-1',ordenLineaId:'ol-1',cantidadAsignada:D('2'),importeAsignado:D('50.00')},
  {id:'cl-2',cuentaId:'acc-1',ordenLineaId:'ol-2',cantidadAsignada:D('1'),importeAsignado:D('25.00')}];
 const account={id:'acc-1',ordenId:'ord-1',estado:'ABIERTA',pagado:D('0'),total:D('75.00'),
  orden:{estado:'ABIERTA',sucursalId:'branch'},cuentaLineasComoCuenta:lines,
  pagosComoCuenta:Array.from({length:over.pagos??0},()=>({})),intentoPagosComoCuenta:[]};
 const tx={
  usuarioRol:{findFirst:vi.fn(async()=>({id:'role'}))},
  cuenta:{findUnique:vi.fn(async()=>account),update:vi.fn(async()=>({}))},
  cuentaLinea:{update:vi.fn(async()=>({}))},
  ordenLinea:{update:vi.fn(async()=>({})),findMany:vi.fn(async()=>[
   {subtotal:D('50.00'),descuento:D('6.67'),canceladaEn:null},
   {subtotal:D('25.00'),descuento:D('3.33'),canceladaEn:null}])},
  orden:{update:vi.fn(async()=>({}))},
  operacionIdempotente:{findUnique:vi.fn(async()=>null),create:vi.fn(async()=>({}))},
  eventoAuditoria:{create:vi.fn(async()=>({}))},eventoOutbox:{create:vi.fn(async()=>({}))}
 };
 const db={$transaction:vi.fn(async (fn:(tx:any)=>Promise<any>)=>fn(tx))};
 return {store:new PaymentsStore(db as unknown as PrismaService,{} as CashStore),tx};
}
const key='discount-key-0001';
describe('Descuento sobre una cuenta',()=>{
 it('applies a percentage, spreads it by cents and updates account and order totals',async()=>{
  const f=context();
  const r=await f.store.discount(actor,'acc-1',{tipo:'PORCENTAJE',valor:'10',motivo:'Cliente frecuente',claveOperacion:key});
  expect(r).toEqual({cuentaId:'acc-1',descuento:'7.50',total:'67.50'});
  const shares=f.tx.ordenLinea.update.mock.calls.map((c:any)=>c[0].data.descuento.increment.toFixed(2));
  expect(shares).toEqual(['5.00','2.50']);
  expect(f.tx.cuenta.update.mock.calls[0][0].data.total.toFixed(2)).toBe('67.50');
  expect(f.tx.orden.update.mock.calls[0][0].data.total.toFixed(2)).toBe('65.00');
 });
 it('gives leftover cents to the largest share so the parts add up exactly',async()=>{
  const f=context();
  await f.store.discount(actor,'acc-1',{tipo:'MONTO',valor:'10.00',motivo:'Cortesía',claveOperacion:key});
  const shares=f.tx.ordenLinea.update.mock.calls.map((c:any)=>c[0].data.descuento.increment);
  expect(shares.reduce((s:Prisma.Decimal,x:Prisma.Decimal)=>s.plus(x),D('0')).toFixed(2)).toBe('10.00');
  expect(shares[0].toFixed(2)).toBe('6.67');
  expect(shares[1].toFixed(2)).toBe('3.33');
 });
 it('refuses discounts that reach the whole total, percentages above 100 and paid accounts',async()=>{
  const f=context();
  await expect(f.store.discount(actor,'acc-1',{tipo:'MONTO',valor:'75.00',motivo:'Todo',claveOperacion:key}))
   .rejects.toThrow('menor al total');
  await expect(f.store.discount(actor,'acc-1',{tipo:'PORCENTAJE',valor:'120',motivo:'Mucho',claveOperacion:key}))
   .rejects.toThrow('100');
  const paid=context({pagos:1});
  await expect(paid.store.discount(actor,'acc-1',{tipo:'MONTO',valor:'5',motivo:'Tarde',claveOperacion:key}))
   .rejects.toThrow('antes de cobrar');
  expect(f.tx.ordenLinea.update).not.toHaveBeenCalled();
 });
});
