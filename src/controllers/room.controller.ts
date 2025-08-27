// src/controllers/room.controller.ts
import { Request, Response, NextFunction } from 'express';
import { Room, Tournament, User } from '../models';
import { Op } from 'sequelize';

export class RoomController {
  // Create a new room
  static async createRoom(req: Request, res: Response, _next: NextFunction): Promise<void> {
    console.log("CREATE ROOM API CALLED", "req.body", req.body);
    try {
      const { tournamentId, roomPassword, maxMembers = 8, minMembers = 2 } = req.body;
      const userId = (req as any).user?.id;

      if (!userId) {
        res.status(401).json({ message: 'User not authenticated' });
        return;
      }

      // Check if tournament exists
      const tournament = await Tournament.findByPk(tournamentId);
      if (!tournament) {
        res.status(404).json({ message: 'Tournament not found' });
        return;
      }

      // Check if user is already in a room for this tournament
      const existingRoom = await Room.findOne({
        where: {
          tournamentId,
          roomMembers: { [Op.contains]: [userId] }
        }
      });

      if (existingRoom) {
        res.status(400).json({ message: 'User already in a room for this tournament' });
        return;
      }

      // Create room with creator as first member
      const room = await Room.create({
        tournamentId,
        roomMembers: [userId],
        roomPassword,
        roomState: 'waiting',
        maxMembers,
        minMembers,
        createdBy: userId,
      });

      res.status(201).json({
        message: 'Room created successfully',
        room: {
          id: room.id,
          tournamentId: room.tournamentId,
          roomMembers: room.roomMembers,
          roomState: room.roomState,
          createdDate: room.createdDate,
          maxMembers: room.maxMembers,
          minMembers: room.minMembers
        }
      });
    } catch (error) {
      console.error('Error creating room:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  // Get all rooms for a tournament
  static async getTournamentRooms(req: Request, res: Response, _next: NextFunction): Promise<void> {
    try {
      const { tournamentId } = req.params;

      const rooms = await Room.findAll({
        where: { tournamentId: parseInt(tournamentId) },
        include: [
          {
            model: Tournament,
            attributes: ['name', 'status']
          },
          {
            model: User,
            as: 'creator',
            attributes: ['id', 'username', 'avatar']
          }
        ],
        order: [['createdDate', 'DESC']]
      });

      res.json({ rooms });
    } catch (error) {
      console.error('Error fetching tournament rooms:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  // Get room details
  static async getRoomDetails(req: Request, res: Response, _next: NextFunction): Promise<void> {
    try {
      const { roomId } = req.params;

      const room = await Room.findByPk(roomId, {
        include: [
          {
            model: Tournament,
            attributes: ['name', 'status', 'entryFee', 'currency']
          },
          {
            model: User,
            as: 'creator',
            attributes: ['id', 'username', 'avatar']
          }
        ]
      });

      if (!room) {
        res.status(404).json({ message: 'Room not found' });
        return;
      }

      res.json({ room });
    } catch (error) {
      console.error('Error fetching room details:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  // Join a room
  static async joinRoom(req: Request, res: Response, _next: NextFunction): Promise<void> {
    try {
      const { roomId } = req.params;
      const { password } = req.body;
      const userId = (req as any).user?.id;

      if (!userId) {
        res.status(401).json({ message: 'User not authenticated' });
        return;
      }

      const room = await Room.findByPk(roomId);
      if (!room) {
        res.status(404).json({ message: 'Room not found' });
        return;
      }

      // Check password
      if (room.roomPassword !== password) {
        res.status(401).json({ message: 'Incorrect room password' });
        return;
      }

      // Check if user is already in the room
      if (room.roomMembers.includes(userId)) {
        res.status(400).json({ message: 'User already in room' });
        return;
      }

      // Check if room is full
      if (room.roomMembers.length >= room.maxMembers) {
        res.status(400).json({ message: 'Room is full' });
        return;
      }

      // Check if room is accepting members
      if (room.roomState !== 'waiting') {
        res.status(400).json({ message: 'Room is not accepting new members' });
        return;
      }

      // Add user to room
      await room.update({
        roomMembers: [...room.roomMembers, userId]
      });

      res.json({
        message: 'Successfully joined room',
        room: {
          id: room.id,
          roomMembers: room.roomMembers,
          roomState: room.roomState
        }
      });
    } catch (error) {
      console.error('Error joining room:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  // Leave a room
  static async leaveRoom(req: Request, res: Response, _next: NextFunction): Promise<void> {
    try {
      const { roomId } = req.params;
      const userId = (req as any).user?.id;

      if (!userId) {
        res.status(401).json({ message: 'User not authenticated' });
        return;
      }

      const room = await Room.findByPk(roomId);
      if (!room) {
        res.status(404).json({ message: 'Room not found' });
        return;
      }

      // Check if user is in the room
      if (!room.roomMembers.includes(userId)) {
        res.status(400).json({ message: 'User not in room' });
        return;
      }

      // Remove user from room
      const updatedMembers = room.roomMembers.filter(id => id !== userId);
      
      // If room becomes empty, delete it
      if (updatedMembers.length === 0) {
        await room.destroy();
        res.json({ message: 'Room deleted as it became empty' });
        return;
      }

      // If creator leaves, assign new creator
      let newCreator = room.createdBy;
      if (room.createdBy === userId) {
        newCreator = updatedMembers[0];
      }

      await room.update({
        roomMembers: updatedMembers,
        createdBy: newCreator
      });

      res.json({
        message: 'Successfully left room',
        room: {
          id: room.id,
          roomMembers: room.roomMembers,
          roomState: room.roomState
        }
      });
    } catch (error) {
      console.error('Error leaving room:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  // Update room state
  static async updateRoomState(req: Request, res: Response, _next: NextFunction): Promise<void> {
    try {
      const { roomId } = req.params;
      const { roomState } = req.body;
      const userId = (req as any).user?.id;

      if (!userId) {
        res.status(401).json({ message: 'User not authenticated' });
        return;
      }

      const room = await Room.findByPk(roomId);
      if (!room) {
        res.status(404).json({ message: 'Room not found' });
        return;
      }

      // Only room creator can change state
      if (room.createdBy !== userId) {
        res.status(403).json({ message: 'Only room creator can change room state' });
        return;
      }

      // Validate state transition
      const validTransitions: { [key: string]: string[] } = {
        'waiting': ['playing', 'cancelled'],
        'playing': ['completed', 'cancelled'],
        'completed': [],
        'cancelled': []
      };

      if (!validTransitions[room.roomState].includes(roomState)) {
        res.status(400).json({ 
          message: `Invalid state transition from ${room.roomState} to ${roomState}` 
        });
        return;
      }

      await room.update({ roomState });

      res.json({
        message: 'Room state updated successfully',
        room: {
          id: room.id,
          roomState: room.roomState
        }
      });
    } catch (error) {
      console.error('Error updating room state:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

  // Delete room (only creator can delete)
  static async deleteRoom(req: Request, res: Response, _next: NextFunction): Promise<void> {
    try {
      const { roomId } = req.params;
      const userId = (req as any).user?.id;

      if (!userId) {
        res.status(401).json({ message: 'User not authenticated' });
        return;
      }

      const room = await Room.findByPk(roomId);
      if (!room) {
        res.status(404).json({ message: 'Room not found' });
        return;
      }

      // Only room creator can delete
      if (room.createdBy !== userId) {
        res.status(403).json({ message: 'Only room creator can delete room' });
        return;
      }

      await room.destroy();

      res.json({ message: 'Room deleted successfully' });
    } catch (error) {
      console.error('Error deleting room:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }
}