import 'temporal-polyfill/full/global';
import { db } from '../src/prisma/db.ts';
async function main() {
  const rows = await db.orm.User.select('id','email').limit(1).all();
  console.log('ok', rows);
  await db.close();
}
main();
