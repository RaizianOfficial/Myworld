CREATE TABLE `squads` (
	`code` text PRIMARY KEY NOT NULL,
	`roster` text NOT NULL,
	`rev` integer DEFAULT 1 NOT NULL,
	`game` text,
	`seed` integer,
	`channel` text,
	`shared` text,
	`launch` integer,
	`t0` integer NOT NULL,
	`t1` integer DEFAULT 0 NOT NULL,
	`t2` integer DEFAULT 0 NOT NULL,
	`t3` integer DEFAULT 0 NOT NULL,
	`m0` text,
	`m1` text,
	`m2` text,
	`m3` text
);
