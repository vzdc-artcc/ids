import {Card, CardContent, List, ListItemButton, ListItemText, ListSubheader, Typography} from "@mui/material";
import prisma from "@/lib/prisma";
import Link from "next/link";
import {getSession} from "@/lib/session";

const TRAINING_MODE = process.env.TRAINING_MODE === 'true';

export default async function Home() {

    const session = await getSession();

    if (!session) {
        return <Typography variant="h6" textAlign="center" sx={{mt: 4,}}>Only members of the ARTCC can access the
            IDS.</Typography>
    }

    const facilities = await prisma.facility.findMany({
        where: {
            hiddenFromPicker: false,
        },
        include: {
            airport: {
                select: {
                    id: true,
                },
            },
            radar: {
                select: {
                    isEnrouteFacility: true,
                },
            },
        },
        orderBy: {
            order: 'asc',
        },
    });

    const sections = [
        {title: 'Airports', href: '/app/airport', facilities: facilities.filter((f) => f.airport)},
        {title: 'Radars', href: '/app/radar', facilities: facilities.filter((f) => f.radar?.isEnrouteFacility === false)},
        {title: 'Enroutes', href: '/app/radar', facilities: facilities.filter((f) => f.radar?.isEnrouteFacility)},
    ];

    return (
        <Card sx={{mt: 2, width: '100%',}}>
            <CardContent>
                <Typography variant="h5" textAlign="center" gutterBottom>Facility Picker</Typography>
                <List
                    sx={{
                        '& ul': {padding: 0},
                    }}
                    subheader={<li/>}
                >
                    <Link href={`/app/tmu`}
                          style={{color: 'limegreen', textDecoration: 'none',}}>
                        <ListItemButton>
                            <ListItemText primary="IDS TMU"/>
                        </ListItemButton>
                    </Link>
                    <Link href={`/app/conflict-probing`}
                          style={{color: 'red', textDecoration: 'none',}}>
                        <ListItemButton>
                            <ListItemText primary="CONFLICT PROBING"/>
                        </ListItemButton>
                    </Link>
                    {TRAINING_MODE && <Link href={`/training/atis`}
                                            style={{color: 'hotpink', textDecoration: 'none',}}>
                        <ListItemButton>
                            <ListItemText primary="TRAINER ATIS"/>
                        </ListItemButton>
                    </Link>}
                    {sections.map(({title, href, facilities}) => (
                        <li key={title}>
                            <ul>
                                <ListSubheader>{title}</ListSubheader>
                                {facilities.map(({id}) => (
                                    <Link key={id} href={`${href}/${id}`}
                                          style={{color: 'inherit', textDecoration: 'none',}}>
                                        <ListItemButton>
                                            <ListItemText primary={id}/>
                                        </ListItemButton>
                                    </Link>
                                ))}
                            </ul>
                        </li>
                    ))}
                </List>
            </CardContent>
        </Card>
    );
}
