import { Request, Response } from 'express';
import { Tournament, User, Registration } from '../models';
import { NotificationService } from '../services/notification.service';
import { AuthRequest } from '../middleware/auth.middleware';
import { z } from 'zod';

declare global {
  namespace Express {
    interface Request {
      admin?: { id: number };
    }
  }
}

const TournamentSchema = z.object({
  name: z.string().min(3),
  theme: z.string().optional(),
  startsAt: z.string().datetime(),
  entryFee: z.number().min(0),
  currency: z.enum(['USDT', 'USDC', 'BTC', 'ETH']),
  startingStack: z.number().int().positive(),
  blindspeed: z.number().int().positive(),
  minPlayers: z.number().int().positive(),
  maxPlayers: z.number().int().positive().optional(),
  prizePlaces: z.number().int().min(1).max(8),
  lateRegMin: z.number().int().min(0),
  prizeStructure: z.array(z.object({
    place: z.number().int().min(1),
    pct: z.number().min(0).max(100)
  })),
});

export const createTournament = async (req: Request, res: Response) => {
  try {
    const parsedBody = {
      ...req.body,
      entryFee: parseFloat(req.body.entryFee) || 0,
      startingStack: parseInt(req.body.startingStack),
      blindspeed: parseInt(req.body.blindspeed),
      minPlayers: parseInt(req.body.minPlayers),
      maxPlayers: req.body.maxPlayers ? parseInt(req.body.maxPlayers) : undefined,
      prizePlaces: parseInt(req.body.prizePlaces),
      lateRegMin: parseInt(req.body.lateRegMin),
      prizeStructure: [], // default empty, can enhance later
      startsAt: req.body.startsAt, // keep as string for validation
    };

    const result = TournamentSchema.safeParse(parsedBody);

    if (!result.success) {
      res.status(400).json({ error: result.error.format() });
      return;
    }

    if (!req.admin) {
      res.status(401).json({ error: "Unauthorized: admin not found" });
      return;
    }


    // Check if admin user exists in database
    const adminUser = await User.findByPk(req.admin.id);

    if (!adminUser) {
      res.status(401).json({ error: "Unauthorized: admin user not found in database" });
      return;
    }

     const tournament = await Tournament.create({
      ...result.data,
      entryFee: String(result.data.entryFee),
      createdBy: req.admin.id,
      status: 'scheduled',
      banner: req.file ? req.file.path : "",
      startsAt: new Date(result.data.startsAt) // convert to Date here
    });

    res.status(201).json({ message: "Tournament created", tournament });
  } catch (err: any) {
    console.error("Tournament Create Error:", err);
    console.error("Error details:", {
      name: err.name,
      message: err.message,
      stack: err.stack,
    });
    res.status(500).json({ error: "Internal Server Error" });
  }
};

export const getAllTournamentsPublic = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;

    const tournaments = await Tournament.findAll({
      order: [['startsAt', 'DESC']],
      include: [
        { model: User, as: 'creator', attributes: ['username'] },
        {
          model: Registration,
          include: [{ model: User, attributes: ['id', 'username', 'avatar','country','email'] }]
        }
      ]
    });

    const userRegistrations = await Registration.findAll({
      where: { userId },
      attributes: ['tournamentId']
    });
    const registeredTournamentIds = new Set(userRegistrations.map(r => r.tournamentId));

    const tournamentsWithStatus = tournaments.map(tournament => {
      const tournamentJSON = tournament.toJSON();
      const t: any = tournamentJSON;
      // Simplify the registrations to a list of players
      const players = t.registrations ? t.registrations.map((r: any) => r.User) : [];
      return {
        ...tournamentJSON,
        isRegistered: registeredTournamentIds.has(tournament.id),
        players
      };
    });

    res.status(200).json(tournamentsWithStatus);
  } catch (err) {
    console.error("Get All Tournaments (Public) Error:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

export const getAllTournaments = async (req: Request, res: Response) => {
  try {
    const tournaments = await Tournament.findAll({
      order: [['startsAt', 'DESC']],
      include: [
        { model: User, as: 'creator', attributes: ['username'] },
        { 
          model: Registration,
          include: [{ model: User, attributes: ['id', 'username', 'avatar'] }]
        }
      ]
    });

    const tournamentsWithPlayers = tournaments.map(tournament => {
      const tournamentJSON = tournament.toJSON();
      const t: any = tournamentJSON;
      
      // Simplify the registrations to a list of players
      const players = t.registrations ? t.registrations.map((r: any) => r.User) : [];
      
      return {
        ...tournamentJSON,
        players
      };
    });

    res.status(200).json(tournamentsWithPlayers);
  } catch (err) {
    console.error("Get All Tournaments Error:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

export const getTournamentById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const tournament = await Tournament.findByPk(id, {
      include: [
        { model: User, as: 'creator', attributes: ['username'] },
        {
          model: Registration,
          include: [{ model: User, attributes: ['id', 'username', 'avatar','country', 'email'] }]
        }
      ]
    });

    if (!tournament) {
      res.status(404).json({ error: "Tournament not found" });
      return;
    }

    const tournamentJSON = tournament.toJSON();
    const t: any = tournamentJSON;

    // Simplify the registrations to a list of players
    const players = t.registrations ? t.registrations.map((r: any) => r.User) : [];


    res.status(200).json({ ...tournamentJSON, players });
  } catch (err) {
    console.error("Get Tournament by ID error:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

export const getTournamentRegistrations = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const registrations = await Registration.findAll({
      where: { tournamentId: id },
      include: [{ model: User, attributes: ['id', 'username', 'email', 'country', 'avatar'] }],
    });


    // Return the full registration objects (with User included)
    res.status(200).json({ registrations });
  } catch (err) {
    console.error('Error in getTournamentRegistrations:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const removeTournamentRegistration = async (req: Request, res: Response) => {
  try {
    const { registrationId } = req.params;
    const registration = await require('../models').Registration.findByPk(registrationId);
    if (!registration) {
      res.status(404).json({ error: 'Registration not found' });
      return;
    }
    await registration.destroy();
    res.status(200).json({ message: 'Player removed from tournament' });
  } catch (err) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const registerForTournament = async (req: AuthRequest, res: Response) => {
  try {
    const { tournamentId: tournamentIdStr } = req.params;   
    const tournamentId = parseInt(tournamentIdStr, 10);
    const userId = req.user!.id;

    if (isNaN(tournamentId)) {
      res.status(400).json({ error: 'Invalid tournament ID' });
      return;
    }

    // Check if tournament exists
    const tournament = await Tournament.findByPk(tournamentId);
    if (!tournament) {
      res.status(404).json({ error: 'Tournament not found' });
      return;
    }

    // Check if user is already registered
    const existingRegistration = await Registration.findOne({
      where: { tournamentId, userId }
    });

    if (existingRegistration) {
      res.status(400).json({ error: 'Already registered for this tournament' });
      return;
    }

    // Create registration
    const registration = await Registration.create({
      tournamentId,
      userId,
      status: 'registered',
      stack: String(tournament.startingStack)
    });

    // Create notifications for the user
    await NotificationService.createTournamentNotifications(tournament, [userId]);

    res.status(201).json({
      message: 'Successfully registered for tournament',
      registration
    });
  } catch (error) {
    console.error('Tournament registration error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const unregisterFromTournament = async (req: AuthRequest, res: Response) => {
  try {
    const { tournamentId: tournamentIdStr } = req.params;
    const tournamentId = parseInt(tournamentIdStr, 10);
    const userId = req.user!.id;

    if (isNaN(tournamentId)) {
      res.status(400).json({ error: 'Invalid tournament ID' });
      return;
    }

    // Check if tournament exists
    const tournament = await Tournament.findByPk(tournamentId);
    if (!tournament) {
      res.status(404).json({ error: 'Tournament not found' });
      return;
    }

    // Check if user is registered
    const existingRegistration = await Registration.findOne({
      where: { tournamentId, userId }
    });

    if (!existingRegistration) {
      res.status(400).json({ error: 'Not registered for this tournament' });
      return;
    }

    // Check if tournament has already started (can't unregister after start)
    const now = new Date();
    const tournamentStartTime = new Date(tournament.startsAt);

    if (now >= tournamentStartTime) {
      res.status(400).json({ error: 'Cannot unregister after tournament has started' });
      return;
    }

    // Remove registration
    await existingRegistration.destroy();

    res.status(200).json({
      message: 'Successfully unregistered from tournament'
    });
  } catch (error) {
    console.error('Tournament unregistration error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateTournamentStatus = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    // Validate status
    const validStatuses = ['scheduled', 'registering', 'running', 'completed', 'cancelled'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid status. Must be one of: scheduled, registering, running, completed, cancelled' });
      return;
    }

    // Check if tournament exists
    const tournament = await Tournament.findByPk(id);
    if (!tournament) {
      res.status(404).json({ error: 'Tournament not found' });
      return;
    }

    // Update the status
    await tournament.update({ status });

    res.status(200).json({
      message: 'Tournament status updated successfully',
      tournament: {
        id: tournament.id,
        name: tournament.name,
        status: tournament.status
      }
    });
  } catch (error) {
    console.error('Tournament status update error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
