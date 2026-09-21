import { pgTable, text, timestamp, uuid, integer, decimal, boolean, jsonb } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: text('id').primaryKey(), // Firebase Auth UID
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const businesses = pgTable('businesses', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  type: text('type'),
  description: text('description'),
  website: text('website'),
  currency: text('currency').default('MYR'),
  timezone: text('timezone').default('Asia/Kuala_Lumpur'),
  ownerId: text('owner_id').references(() => users.id).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const members = pgTable('members', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessId: uuid('business_id').references(() => businesses.id).notNull(),
  userId: text('user_id').references(() => users.id).notNull(),
  role: text('role').notNull().default('admin'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const products = pgTable('products', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessId: uuid('business_id').references(() => businesses.id).notNull(),
  name: text('name').notNull(),
  description: text('description'),
  sku: text('sku'),
  price: decimal('price', { precision: 10, scale: 2 }).notNull(),
  stock: integer('stock').default(0),
  status: text('status').default('Active'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const customers = pgTable('customers', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessId: uuid('business_id').references(() => businesses.id).notNull(),
  name: text('name').notNull(),
  email: text('email'),
  phone: text('phone'),
  totalSpent: decimal('total_spent', { precision: 10, scale: 2 }).default('0'),
  ordersCount: integer('orders_count').default(0),
  createdAt: timestamp('created_at').defaultNow(),
});

export const orders = pgTable('orders', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessId: uuid('business_id').references(() => businesses.id).notNull(),
  customerId: uuid('customer_id').references(() => customers.id),
  status: text('status').default('Pending'),
  total: decimal('total', { precision: 10, scale: 2 }).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const knowledgeDocuments = pgTable('knowledge_documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessId: uuid('business_id').references(() => businesses.id).notNull(),
  title: text('title').notNull(),
  content: text('content'),
  type: text('type').default('Text'),
  status: text('status').default('Indexed'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const aiAgents = pgTable('ai_agents', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessId: uuid('business_id').references(() => businesses.id).notNull(),
  name: text('name').notNull(),
  description: text('description'),
  systemInstructions: text('system_instructions'),
  status: text('status').default('Active'),
  color: text('color').default('bg-emerald-500'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const automations = pgTable('automations', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessId: uuid('business_id').references(() => businesses.id).notNull(),
  name: text('name').notNull(),
  trigger: text('trigger').notNull(),
  action: text('action').notNull(),
  status: text('status').default('Active'),
  runs: integer('runs').default(0),
  createdAt: timestamp('created_at').defaultNow(),
});
