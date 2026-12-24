import {Prisma} from '../../../../generated/prisma/client.js';
import type {PrismaService} from '../../../../infrastructure/database/prisma/prisma.service.js';
import {fold,foldedContains} from '../../../../infrastructure/database/prisma/accent-insensitive.js';

/**
 * Search for the cashier's order lists and the kitchen board. People type what they remember,
 * without accents: a name, a table, a room, what was ordered. Every word has to appear, in any
 * of those places ("mesa 3 terraza", "jose pizza").
 *
 * PostgreSQL compares accents literally, so each word is first resolved to the values that are
 * actually stored ("jose" → «José»), and the query then filters by those.
 */
export type SearchCriterion={table:string}|{text:string};

const MAX_WORDS=6;

export function searchCriteria(term?:string):SearchCriterion[]{
 const search=term?.trim();
 if(!search)return [];
 // "mesa Barra": table labels are not always numbers.
 const onlyTable=/^mesa\s*([\w-]+)$/i.exec(search)?.[1];
 if(onlyTable)return [{table:onlyTable}];
 return search.replace(/\bmesa\s*(?=\d)/gi,'mesa:').split(/\s+/)
  .filter(word=>word.toLowerCase()!=='mesa').slice(0,MAX_WORDS)
  .map(word=>{
   // A bare short number means the table: order numbers contain digits everywhere.
   const table=/^mesa:([\w-]+)$/.exec(word)?.[1]??(/^\d{1,3}$/.test(word)?word:null);
   return table?{table}:{text:word};
  });
}

type Kind='cliente'|'sala'|'nota'|'producto'|'extra'|'notaLinea';
export type Spellings=Record<Kind,string[]>;

/**
 * Stored values of the branch containing the word. Runs outside the serializable transaction on
 * purpose: these scans must never make a sale retry.
 */
async function spellings(db:PrismaService,branch:string,word:string):Promise<Spellings>{
 const rows=await db.$queryRaw<{kind:Kind;value:string}[]>`
  SELECT 'cliente' AS kind,"id" AS value FROM "Cliente" WHERE ${foldedContains(Prisma.sql`"nombre"`,word)}
  UNION SELECT 'sala',"id" FROM "Sala"
   WHERE "sucursalId"=${branch} AND ${foldedContains(Prisma.sql`"nombre"`,word)}
  UNION SELECT 'nota',"observaciones" FROM "Orden"
   WHERE "sucursalId"=${branch} AND ${foldedContains(Prisma.sql`"observaciones"`,word)}
  UNION SELECT 'producto',l."nombreSnapshot" FROM "OrdenLinea" l JOIN "Orden" o ON o."id"=l."ordenId"
   WHERE o."sucursalId"=${branch} AND ${foldedContains(Prisma.sql`l."nombreSnapshot"`,word)}
  UNION SELECT 'extra',m."nombreSnapshot" FROM "OrdenLineaModificador" m
   JOIN "OrdenLinea" l ON l."id"=m."ordenLineaId" JOIN "Orden" o ON o."id"=l."ordenId"
   WHERE o."sucursalId"=${branch} AND ${foldedContains(Prisma.sql`m."nombreSnapshot"`,word)}
  UNION SELECT 'notaLinea',l."notasCocina" FROM "OrdenLinea" l JOIN "Orden" o ON o."id"=l."ordenId"
   WHERE o."sucursalId"=${branch} AND ${foldedContains(Prisma.sql`l."notasCocina"`,word)}`;
 const found:Spellings={cliente:[],sala:[],nota:[],producto:[],extra:[],notaLinea:[]};
 for(const row of rows)found[row.kind].push(row.value);
 return found;
}

/** «llevar», «mostrador», «domicilio»: the service mode as the screens call it. */
const MODES={PARA_LLEVAR:'para llevar',MOSTRADOR:'en mostrador',DELIVERY:'a domicilio delivery'} as const;
const byTable=(numero:string):Prisma.OrdenWhereInput=>
 ({ocupacionMesa:{mesa:{numero:{equals:numero,mode:'insensitive'}}}});

/** Where a word can be found on the order itself. */
function inOrder(text:string,found:Spellings):Prisma.OrdenWhereInput[]{
 const word=fold(text);
 const modes=word.length<4?[]:(Object.keys(MODES) as (keyof typeof MODES)[])
  .filter(mode=>MODES[mode].includes(word));
 return [{numero:{contains:text,mode:'insensitive'}},
  {clienteId:{in:found.cliente}},
  {observaciones:{in:found.nota}},
  {ocupacionMesa:{mesa:{salaId:{in:found.sala}}}},
  byTable(text),
  ...(modes.length?[{modalidad:{in:modes}}]:[])];
}

/** Order lists (open accounts and history): who, where, which order or its note. */
export async function orderSearch(db:PrismaService,branch:string,term?:string):Promise<Prisma.OrdenWhereInput>{
 const criteria=searchCriteria(term);
 if(!criteria.length)return {};
 return {AND:await Promise.all(criteria.map(async c=>
  'table' in c?byTable(c.table):{OR:inOrder(c.text,await spellings(db,branch,c.text))}))};
}

/** Kitchen board: the same, plus the ticket number and what has to be prepared. */
export async function ticketSearch(db:PrismaService,branch:string,term?:string):Promise<Prisma.ComandaWhereInput>{
 const criteria=searchCriteria(term);
 if(!criteria.length)return {};
 return {AND:await Promise.all(criteria.map(async(c):Promise<Prisma.ComandaWhereInput>=>{
  if('table' in c)return {orden:byTable(c.table)};
  const found=await spellings(db,branch,c.text);
  const line=(where:Prisma.OrdenLineaWhereInput):Prisma.ComandaWhereInput=>
   ({comandaLineasComoComanda:{some:{ordenLinea:where}}});
  return {OR:[{numero:{contains:c.text,mode:'insensitive'}},
   {orden:{OR:inOrder(c.text,found)}},
   line({nombreSnapshot:{in:found.producto}}),
   line({ordenLineaModificadoresComoOrdenLinea:{some:{nombreSnapshot:{in:found.extra}}}}),
   line({notasCocina:{in:found.notaLinea}})]};
 }))};
}
