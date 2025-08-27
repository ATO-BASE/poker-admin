import {
  Model, DataTypes, InferAttributes, InferCreationAttributes,
  CreationOptional, Sequelize
} from 'sequelize';

export class Tournament extends Model<
  InferAttributes<Tournament>, InferCreationAttributes<Tournament>
> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare banner: string;
  declare theme?: string;
  declare status: 'scheduled' | 'registering' | 'running' | 'completed' | 'cancelled';
  declare startsAt: Date;
  declare entryFee: string;
  declare currency: 'USDT' | 'USDC' | 'BTC' | 'ETH';
  declare startingStack: number;
  declare blindspeed: number;      // seconds
  declare minPlayers: number;
  declare maxPlayers?: number;
  declare prizePlaces: number;      // 4 / 8
  declare lateRegMin: number;      // minutes after start
  declare prizeStructure: any;         // JSON e.g. [{place:1,pct:50},...]
  declare createdBy: number;

  static initModel(sequelize: Sequelize) {
    Tournament.init({
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      name: { type: DataTypes.STRING(128), allowNull: false },
      banner: { type: DataTypes.STRING },
      theme: { type: DataTypes.STRING(64) },
      status: { type: DataTypes.ENUM('scheduled', 'registering', 'running', 'completed', 'cancelled'), defaultValue: 'scheduled' },
      startsAt: { type: DataTypes.DATE, allowNull: false },
      entryFee: { type: DataTypes.DECIMAL(18, 2), allowNull: false },
      currency: { type: DataTypes.ENUM('USDT', 'USDC', 'BTC', 'ETH'), allowNull: false },
      startingStack: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      blindspeed: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      minPlayers: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      maxPlayers: { type: DataTypes.INTEGER.UNSIGNED },
      prizePlaces: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false },
      lateRegMin: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      prizeStructure: { type: DataTypes.JSON },
      createdBy: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    }, { sequelize, tableName: 'tournaments' });
  }
}
