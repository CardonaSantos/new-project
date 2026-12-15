import {describe,expect,it,vi} from 'vitest';
import {Prisma} from '../../../../generated/prisma/client.js';
import type {PrismaService} from '../../../../infrastructure/database/prisma/prisma.service.js';
import type {Principal} from '../../../auth/application/auth.service.js';
import {PaymentsStore} from './payments.store.js';
import type {CashStore} from './cash.store.js';
const actor={id:'cashier-1'} as Principal;
const D=(v:string)=>new Prisma.Decimal(v);
function context(over:{pagado?:string;pagos?:number}={}){
 const lines=[
  {id:'cl-1',cuentaId:'acc-1',ordenLineaId:'ol-1',cantidadAsignada:D('5'),importeAsignado:D('50.00')},
  {id:'cl-2',cuentaId:'acc-1',ordenLineaId:'ol-2',cantidadAsignada:D('1'),importeAsignado:D('33.33')}];
 const account={id:'acc-1',ordenId:'ord-1',estado:'ABIERTA',pagado:D(over.pagado??'0'),
  orden:{estado:'ABIERTA',sucursalId:'branch'},cuentaLineasComoCuenta:lines,
  pagosComoCuenta:Array.from({length:over.pagos??0},()=>({})),intentoPagosComoCuenta:[]};
 const tx={
  usuarioRol:{findFirst:vi.fn(async()=>({id:'role'}))},
  cuenta:{findUnique:vi.fn(async()=>account),count:vi.fn(async()=>2),
   create:vi.fn(async({data}:any)=>({id:'acc-new',...data})),update:vi.fn(async()=>({}))},
  cuentaLinea:{update:vi.fn(async()=>({})),delete:vi.fn(async()=>({}))},
  operacionIdempotente:{findUnique:vi.fn(async()=>null),create:vi.fn(async()=>({}))},
  eventoAuditoria:{create:vi.fn(async()=>({}))},eventoOutbox:{create:vi.fn(async()=>({}))}
 };
 const db={$transaction:vi.fn(async (fn:(tx:any)=>Promise<any>)=>fn(tx))};
 return {store:new PaymentsStore(db as unknown as PrismaService,{} as CashStore),tx};
}
const key='split-off-key-0001';
describe('Separar productos de una cuenta',()=>{
 it('splits part of a line quantity into a new account and keeps totals reconciled',async()=>{
  const f=context();
  const result=await f.store.splitOff(actor,'acc-1',{lineas:[{ordenLineaId:'ol-1',cantidad:'2'}],claveOperacion:key});
  expect(result.cuentaId).toBe('acc-new');
  const created=f.tx.cuenta.create.mock.calls[0][0].data;
  expect(created.total.toFixed(2)).toBe('20.00');
  expect(created.nombre).toBe('Cuenta 3');
  expect(f.tx.cuentaLinea.update).toHaveBeenCalledWith({where:{id:'cl-1'},
   data:{cantidadAsignada:D('3'),importeAsignado:D('30.00')}});
  expect(f.tx.cuenta.update.mock.calls[0][0].data.total.toFixed(2)).toBe('63.33');
 });
 it('refuses to move every product out of the original account',async()=>{
  const f=context();
  await expect(f.store.splitOff(actor,'acc-1',{lineas:[
   {ordenLineaId:'ol-1',cantidad:'5'},{ordenLineaId:'ol-2',cantidad:'1'}],claveOperacion:key}))
   .rejects.toThrow('al menos un producto');
  expect(f.tx.cuenta.create).not.toHaveBeenCalled();
 });
 it('refuses quantities above what the account holds and accounts that already have payments',async()=>{
  const f=context();
  await expect(f.store.splitOff(actor,'acc-1',{lineas:[{ordenLineaId:'ol-1',cantidad:'6'}],claveOperacion:key}))
   .rejects.toThrow('Cantidad a separar inválida');
  const paid=context({pagos:1});
  await expect(paid.store.splitOff(actor,'acc-1',{lineas:[{ordenLineaId:'ol-1',cantidad:'1'}],claveOperacion:key}))
   .rejects.toThrow('sin pagos');
 });
});
