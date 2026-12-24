import {Prisma} from '../../../generated/prisma/client.js';

/**
 * PostgreSQL compares accents literally, so «jose» would not find «José». These helpers fold both
 * sides the same way. translate() needs no extension or migration, and does not depend on the
 * database locale.
 */
export const fold=(text:string)=>text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();

const ACCENTED='ÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇáàäâãéèëêíìïîóòöôõúùüûñç';
const PLAIN=fold(ACCENTED);

/** `column contains word`, ignoring accents and capitals. */
export const foldedContains=(column:Prisma.Sql,word:string)=>{
 const like='%'+fold(word).replace(/[\\%_]/g,'\\$&')+'%';
 return Prisma.sql`lower(translate(${column},${ACCENTED},${PLAIN})) LIKE ${like}`;
};
