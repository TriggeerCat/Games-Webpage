// Виконується mongo-образом ОДИН раз — під час першої ініціалізації порожнього тому.
// Створює окремого користувача застосунку з правами лише на свою БД
// (принцип найменших привілеїв: backend не знає root-пароля).
const dbName = process.env.MONGO_APP_DB;
const user = process.env.MONGO_APP_USER;
const pwd = process.env.MONGO_APP_PASSWORD;

if (!dbName || !user || !pwd) {
    throw new Error("MONGO_APP_DB, MONGO_APP_USER, MONGO_APP_PASSWORD must be set");
}

db.getSiblingDB(dbName).createUser({
    user,
    pwd,
    roles: [{ role: "readWrite", db: dbName }]
});

print(`Created application user '${user}' for database '${dbName}'`);
