import {sqliteTable, text, integer} from 'drizzle-orm/sqlite-core';
export const squads=sqliteTable('squads',{
 code:text('code').primaryKey(),roster:text('roster').notNull(),rev:integer('rev').notNull().default(1),
 game:text('game'),seed:integer('seed'),channel:text('channel'),shared:text('shared'),launch:integer('launch'),
 t0:integer('t0').notNull(),t1:integer('t1').notNull().default(0),t2:integer('t2').notNull().default(0),t3:integer('t3').notNull().default(0),
 m0:text('m0'),m1:text('m1'),m2:text('m2'),m3:text('m3')
});
