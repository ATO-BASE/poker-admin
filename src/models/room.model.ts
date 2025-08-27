import {
  Model, DataTypes, InferAttributes, InferCreationAttributes,
  CreationOptional, Sequelize
} from 'sequelize';

export class Room extends Model<
  InferAttributes<Room>, InferCreationAttributes<Room>
> {
  declare id: CreationOptional<number>;
  declare tournamentId: number;
  declare roomMembers: number[]; // Array of user IDs
  declare roomPassword: string;
  declare roomState: 'waiting' | 'playing' | 'completed' | 'cancelled';
  declare createdDate: CreationOptional<Date>;
  declare createdBy: number;
  declare maxMembers: number;
  declare minMembers: number;

  static initModel(sequelize: Sequelize) {
    Room.init({
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      tournamentId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      roomMembers: { 
        type: DataTypes.JSON, 
        allowNull: false, 
        defaultValue: [],
        validate: {
          isValidMemberCount(value: number[]) {
            if (value.length < 1) {
              throw new Error('Room must have at least 1 member');
            }
            if (value.length > 8) {
              throw new Error('Room cannot have more than 8 members');
            }
          }
        }
      },
      roomPassword: { type: DataTypes.STRING(128), allowNull: false },
      roomState: { 
        type: DataTypes.ENUM('waiting', 'playing', 'completed', 'cancelled'), 
        defaultValue: 'waiting' 
      },
      createdDate: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
      createdBy: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      maxMembers: { type: DataTypes.INTEGER.UNSIGNED, defaultValue: 8 },
      minMembers: { type: DataTypes.INTEGER.UNSIGNED, defaultValue: 2 }
    }, { 
      sequelize, 
      tableName: 'rooms',
      timestamps: true,
      createdAt: 'createdDate',
      updatedAt: false
    });
  }
}
